### Fixed

- An update no longer restarts the app in the middle of a game. While any arcade game, Café Games table, Guess! or Spot On is open (playing, paused, between turns, on its start or game-over card) the update waits, and a small "Update ready: applies when you leave the game" note says so; it applies once you leave the game.
- A game in progress is kept on the phone, so nothing the app does to itself loses it: after an update's restart, iOS closing the app in the background, or a crash, the app opens straight back into the game, paused, with its score, turn and timer where they were. Café Games against Bot keeps its board, and Spot On opens a turn kept on its secret on passing the phone again.
- After half an hour or more in the background, an open game no longer holds an update back: it's saved first, and carries on after the restart.

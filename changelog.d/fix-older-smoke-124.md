### Fixed

- 2.14.124 reaches phones on the older build: its smoke run tapped Shooter on the games list, the app got the touch, and the game didn't open, on both attempts. The bundle opens Shooter fine on the older build. The run now lets the games list settle before tapping a game, and taps once more if the list is still showing, so a tap the slow CI Mac drops no longer holds back an update.

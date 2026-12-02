### Fixed

- Dash no longer crashes as it opens on the new iOS build. It is drawn the way it was before the new Skia renderer, which stays off until it has been tested in a release build on a phone.
- Tilt steering in Dash can't stop the game: a sensor that won't start puts the run back on touch, and a reading that isn't a number is skipped.
- If the tilt sensor stops during a run, sideways swipes steer Dash again from where the tilt left you.

### Changed

- Dash's tilt is gentler: the runner reaches the edge of the path at 8 degrees of tilt instead of 5.

### Changed

- CI's `ci` check runs lint, the Expo version check, knip and the typecheck while the unit tests run, on the same runner, instead of one after another. It was the last check to finish on a third of green PR runs (8.6 minutes, median).
- A web verify check that times out now says what it was waiting for and on which line of the check, instead of only "Timeout 30000ms exceeded".

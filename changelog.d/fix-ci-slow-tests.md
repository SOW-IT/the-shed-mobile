### Changed

- **Swoop does less work each frame, for the same flight.** It works out each day's rules once, not every frame, and
  its camera looks for the lowest ground once a frame, not at every zoom it tries.
- **The unit tests take about half as long.** Swoop's and Flap's slowest tests do less work, and CI runs the game
  simulations without coverage.
- **The Archer's hawk check on iPhone fails unless the hawk comes and moves over the Archer.**

### Fixed

- **Slicer's web check no longer fails now and then on a busy machine.** Its
  swipes and its late wave now play on the page's own clock, a frame at a
  time, and the late wave is the same every run, so a slow runner or a wave
  that happens to toss no hazard can't fail it. Nothing changes in the game.
- **"Verify web" no longer fails a PR whose plan has a single shard.** With one
  artifact to fetch, GitHub unpacked it without its folder, and the summary
  read the shard as having no report though it had passed.

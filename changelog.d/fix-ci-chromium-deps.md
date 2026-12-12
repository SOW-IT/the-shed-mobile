### Changed

- **CI: the sweep and verify jobs start Chromium without apt.** The runner
  already has every library Chromium links against, so the few missing fonts
  now come from the jobs' own cache and the Ubuntu and Microsoft package
  mirrors are only used when that doesn't work.

### Fixed

- **CI: a 403 from Microsoft's package server no longer fails a verify
  shard.** Its source is left out when apt does run; nothing Chromium needs
  comes from there.

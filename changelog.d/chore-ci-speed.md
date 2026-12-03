### Changed
- CI is faster: the web sweep opens its signed-out screens side by side with the signed-in ones, Verify web's jobs are sized by measured time (the checks by each one's time on CI, the screens by how long a screen takes there), and the slowest unit test file runs in about a third of the time.
- A core change's screens run in up to nine CI jobs instead of six, about 15 minutes each instead of 25-30.

### Fixed
- CI's Chromium install retries now work: a stalled attempt's apt-get kept the package lock, so every retry failed at once.
- Playwright's system packages are cached per runner image as well, and each install attempt gets 150 s, so a slow Ubuntu mirror no longer fails a job three times over.
- Hop's web check no longer fails now and then with "fell off in all 3 tries": it rewinds its seeded random numbers just before each run, so every run lays out the same platforms.

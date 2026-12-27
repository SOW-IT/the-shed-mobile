### Fixed
- **A pull request that would make the over-the-air update too big now fails before it merges.** Expo refuses an update with more than 1,000 files for one platform, which stopped 2.17.350 reaching phones. `ci` now counts each platform's files and fails above 975, saying how to get back under; `assets/README.md` explains the count.

### Changed
- The verify map (`scripts/verify/feature-map.json`) keeps one name to a line, sorted, so two PRs adding to the same area merge without a conflict. `node scripts/feature-map-tidy.mjs` lays it out; a unit test fails until it is.
- Verify web splits its checks by timings measured on 14-17 Dec, and `node scripts/check-seconds.mjs --days 3 --write` measures them again from recent runs.

### Fixed
- The World chat paging check no longer fails when someone says something while it scrolls back: it counts only the earlier lines that come in above.

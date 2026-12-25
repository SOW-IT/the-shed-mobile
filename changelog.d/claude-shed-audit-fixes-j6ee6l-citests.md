### Changed
- **The main test job is quicker.** The café, golf and boss games that tests play out in full no longer run with coverage, which made them several times slower.
### Fixed
- **A release waits up to three hours for its tests.** It gave up after one when GitHub's machines were busy, and it then had to be started again by hand.

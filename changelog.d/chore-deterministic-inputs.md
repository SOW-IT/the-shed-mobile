### Changed

- Verify's checks see the same inputs every run: every sweep and check page reads Sydney time in en-AU (CI runs in UTC), and on verify's and the CI sweep's local backends mahjong deals the same hands from the same dice (`VERIFY_RANDOM_SEED`, set nowhere else).
- The web mahjong check waits for the table's state instead of fixed pauses, and leaves its table when it fails, so one failure no longer takes the World checks after it down too.

### Added

- A unit test holds the web checks' fixed waits (`waitForTimeout`) to a budget per check that can only go down; a new check gets none unless its entry in `scripts/verify/sleep-budget.json` says how many.

### Fixed

- A full verify run no longer fails small-targets in its after phase: the seeded event ended an hour after the run's seed time, so by the after-phase checks the roll call counted it as over and hid "Add guest". It now runs six hours past it.

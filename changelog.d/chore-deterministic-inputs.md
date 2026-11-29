### Changed

- Verify's checks see the same inputs every run: every sweep and check page reads Sydney time in en-AU (CI runs in UTC), and on verify's and the CI sweep's local backends mahjong deals the same hands from the same dice (`VERIFY_RANDOM_SEED`, set nowhere else).
- The web mahjong check waits for the table's state instead of fixed pauses, and leaves its table when it fails, so one failure no longer takes the World checks after it down too.

### Added

- A unit test holds the web checks' fixed waits (`waitForTimeout`) to a budget per check that can only go down; new checks start at zero.

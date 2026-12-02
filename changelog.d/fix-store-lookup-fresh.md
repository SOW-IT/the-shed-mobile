### Fixed

- The hourly App Store lookup asks Apple for a fresh reply instead of a cached one, so a phone on an older store build is sent to the App Store as soon as the new build is live, and an older (stale) reply never lowers the live version it has recorded.

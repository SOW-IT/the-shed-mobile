### Added

- A nightly workflow (EAS Staging (nightly), 04:00 AEDT) builds and submits the staging iOS app by itself when `main`'s native code no longer matches the last staging build, so the staging app keeps taking over-the-air updates instead of sitting on an old build for weeks. It does nothing when they match, never builds production, logs this month's EAS build count and stops at 12 iOS builds a month, and posts to Google Chat when it builds. Run by hand, it's a dry run by default, and **pretend_changed** walks the build path without building.

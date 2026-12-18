# verify: scoped, passed

Commit b593894a86 on feat/plains-mage-layer3, against origin/main at 0e2023c.

- because --only plains

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| after: local backend | ✔ pass | 77s | after functions on :3270, Plains room on :8794 |
| after: web | ✔ pass | 136s | route screens not opened (--skip routes); checks passed: plains-mage-layer3 |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-mage-layer3 | web | after | pass | ✔ | 32s |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |

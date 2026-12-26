# verify: scoped, passed

Commit ed672970ba plus uncommitted changes on feat/signed-out-opens-games, against origin/main at 410caf9.
Each check ran 3 times in a row; a check that passed only some of them counts as failed (flaky).

- because --only org

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 1s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, metro :8092, maestroDriver :22188 |
| after: local backend | ✔ pass | 19s | after functions on :3270, Plains room on :8794 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 4s |  |
| after: iOS | ✔ pass | 216s | 4 screenshots, every one settled; checks passed: people-signed-out |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| people-signed-out | ios | after | pass | ✔✔✔ | 37s |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |  |

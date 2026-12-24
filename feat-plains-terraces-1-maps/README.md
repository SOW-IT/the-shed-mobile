# verify: scoped, passed

Commit fcddea78ed on feat/plains-terraces-1-maps, against origin/main at 27fb9d6.

- because --only plains

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 1s |  |
| native fingerprint | ✔ pass | 3s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 176s |  |
| unused code (knip) | ✔ pass | 8s |  |
| typecheck | ✔ pass | 32s |  |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, metro :8092, maestroDriver :22187 |
| after: local backend | ✔ pass | 47s | after functions on :3270, Plains room on :8794 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 302s | 6 screenshots; still moving after 10 frames: admin-world; checks passed: plains-terraces |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-terraces | ios | after | pass | ✔ | 163s |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `admin-world` | (none) | <img src="after/ios/admin-world.png" width="260"> |  |
| ios `admin-world_sheet_character` | (none) | <img src="after/ios/admin-world_sheet_character.png" width="260"> |  |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |  |
